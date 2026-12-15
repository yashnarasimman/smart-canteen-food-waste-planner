from datetime import date, datetime, timezone

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    overrides: Mapped[list["ManagerOverride"]] = relationship(back_populates="manager")


class FoodItem(Base):
    __tablename__ = "food_items"
    __table_args__ = (
        CheckConstraint("unit_cost >= 0", name="ck_item_unit_cost_nonnegative"),
        CheckConstraint("stock_quantity >= 0", name="ck_item_stock_nonnegative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), default="General", nullable=False)
    unit: Mapped[str] = mapped_column(String(30), default="portion", nullable=False)
    unit_cost: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    stock_quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    records: Mapped[list["DailyRecord"]] = relationship(back_populates="item", cascade="all, delete-orphan")
    forecasts: Mapped[list["Forecast"]] = relationship(back_populates="item", cascade="all, delete-orphan")
    simulations: Mapped[list["Simulation"]] = relationship(back_populates="item", cascade="all, delete-orphan")
    overrides: Mapped[list["ManagerOverride"]] = relationship(back_populates="item", cascade="all, delete-orphan")


class DailyRecord(Base):
    __tablename__ = "daily_records"
    __table_args__ = (
        CheckConstraint("prepared >= 0 AND sold >= 0 AND leftover >= 0 AND disposed >= 0", name="ck_record_quantities_nonnegative"),
        CheckConstraint("prepared = sold + leftover + disposed", name="ck_record_quantity_balance"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False, index=True)
    record_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    prepared: Mapped[int] = mapped_column(Integer, nullable=False)
    sold: Mapped[int] = mapped_column(Integer, nullable=False)
    leftover: Mapped[int] = mapped_column(Integer, nullable=False)
    disposed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    stockout: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    item: Mapped[FoodItem] = relationship(back_populates="records")


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    scheduled_for: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    demand_multiplier: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="planned", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)


class Forecast(Base):
    __tablename__ = "forecasts"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    method: Mapped[str] = mapped_column(String(40), nullable=False)
    horizon: Mapped[int] = mapped_column(Integer, nullable=False)
    payload: Mapped[str] = mapped_column(Text, nullable=False)
    item: Mapped[FoodItem] = relationship(back_populates="forecasts")


class Simulation(Base):
    __tablename__ = "simulations"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    horizon: Mapped[int] = mapped_column(Integer, nullable=False)
    shortage_penalty: Mapped[float] = mapped_column(Float, nullable=False)
    payload: Mapped[str] = mapped_column(Text, nullable=False)
    item: Mapped[FoodItem] = relationship(back_populates="simulations")


class ManagerOverride(Base):
    __tablename__ = "manager_overrides"

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False)
    manager_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    forecast_id: Mapped[int | None] = mapped_column(ForeignKey("forecasts.id", ondelete="SET NULL"))
    recommended_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    approved_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    manager: Mapped[User | None] = relationship(back_populates="overrides")
    item: Mapped[FoodItem] = relationship(back_populates="overrides")
